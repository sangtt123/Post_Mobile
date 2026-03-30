import React, { useState, useEffect, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import {
    ShoppingCart,
    Monitor,
    Smartphone,
    CheckCircle2,
    Clock,
    Plus,
    Minus,
    X,
    QrCode,
    Banknote,
    LayoutDashboard,
    Settings,
    TrendingUp,
    ChevronRight,
    Trash2,
    Edit2,
    BarChart3,
    Calendar,
    Package
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    LineChart,
    Line
} from 'recharts';
import { format, parseISO, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { Discount, Product, Topping, Category, Order, CartItem, AdminInfo } from './types';
import { cn, formatPrice } from './utils';

const socket: Socket = io();

const getDailyOrderNumber = (order: Order, allOrders: Order[]) => {
    if (!order || !order.created_at) return order?.id || 0;
    const orderDate = new Date(order.created_at).toDateString();
    const dailyOrders = allOrders
        .filter(o => new Date(o.created_at).toDateString() === orderDate)
        .sort((a, b) => a.id - b.id);
    const index = dailyOrders.findIndex(o => o.id === order.id);
    return index + 1;
};

export default function App() {
    const [view, setView] = useState<'selection' | 'mobile' | 'QR' | 'pc' | 'admin'>('selection');

    if (view === 'selection') {
        return (
            <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
                <div className="max-w-md w-full grid grid-cols-1 gap-4">
                    <h1 className="text-3xl font-serif italic text-center mb-8 text-stone-800">Milk Tea POS</h1>
                    <button
                        onClick={() => setView('pc')}
                        className="flex items-center justify-between p-6 bg-white rounded-2xl shadow-sm border border-stone-200 hover:border-stone-400 transition-all group"
                    >
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-stone-100 rounded-xl group-hover:bg-stone-800 group-hover:text-white transition-colors">
                                <Monitor size={24} />
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-lg">Màn hình PC</p>
                                <p className="text-sm text-stone-500">Theo dõi & Quản lý đơn hàng</p>
                            </div>
                        </div>
                        <ChevronRight className="text-stone-300" />
                    </button>

                    <button
                        onClick={() => setView('mobile')}
                        className="flex items-center justify-between p-6 bg-white rounded-2xl shadow-sm border border-stone-200 hover:border-stone-400 transition-all group"
                    >
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-stone-100 rounded-xl group-hover:bg-stone-800 group-hover:text-white transition-colors">
                                <Smartphone size={24} />
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-lg">Màn hình Mobile</p>
                                <p className="text-sm text-stone-500">Order món cho khách</p>
                            </div>
                        </div>
                        <ChevronRight className="text-stone-300" />
                    </button>

                    <button
                        onClick={() => setView('QR')}
                        className="flex items-center justify-between p-6 bg-white rounded-2xl shadow-sm border border-stone-200 hover:border-stone-400 transition-all group"
                    >
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-stone-100 rounded-xl group-hover:bg-stone-800 group-hover:text-white transition-colors">
                                <QrCode size={24} />
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-lg">Màn hình QR</p>
                                <p className="text-sm text-stone-500">Quét mã QR</p>
                            </div>
                        </div>
                        <ChevronRight className="text-stone-300" />
                    </button>

                    <button
                        onClick={() => setView('admin')}
                        className="flex items-center justify-between p-6 bg-white rounded-2xl shadow-sm border border-stone-200 hover:border-stone-400 transition-all group"
                    >
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-stone-100 rounded-xl group-hover:bg-stone-800 group-hover:text-white transition-colors">
                                <Settings size={24} />
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-lg">Quản trị</p>
                                <p className="text-sm text-stone-500">Menu & Doanh thu</p>
                            </div>
                        </div>
                        <ChevronRight className="text-stone-300" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-stone-50">
            {view === 'mobile' && <MobileView onBack={() => setView('selection')} />}
            {view === 'pc' && <PCView onBack={() => setView('selection')} />}
            {view === 'QR' && <QRView onBack={() => setView('selection')} />}
            {view === 'admin' && <AdminView onBack={() => setView('selection')} />}
        </div>
    );
}

// --- MOBILE VIEW (ORDERING & MANAGEMENT) ---
function MobileView({ onBack }: { onBack: () => void }) {
    const [activeTab, setActiveTab] = useState<'order' | 'manage' | 'history'>('order');
    const [products, setProducts] = useState<Product[]>([]);
    const [toppings, setToppings] = useState<Topping[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [activeCategory, setActiveCategory] = useState<number | null>(null);
    const [cart, setCart] = useState<CartItem[]>(() => {
        const saved = localStorage.getItem('pos_cart');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { return []; }
        }
        return [];
    });
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
    const [selectedToppings, setSelectedToppings] = useState<Topping[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
    const [notification, setNotification] = useState<string | null>(null);
    const [activeOrderIdOnPC, setActiveOrderIdOnPC] = useState<number | null>(null);
    const [manualDiscount, setManualDiscount] = useState<number>(0);
    const [manualDiscountType, setManualDiscountType] = useState<'fixed' | 'percentage'>('fixed');
    const [editingOrderId, setEditingOrderId] = useState<number | null>(() => {
        const saved = localStorage.getItem('pos_editing_id');
        if (saved) {
            try { return JSON.parse(saved); } catch (e) { return null; }
        }
        return null;
    });

    // Save cart to localStorage on change
    useEffect(() => {
        localStorage.setItem('pos_cart', JSON.stringify(cart));
        localStorage.setItem('pos_editing_id', JSON.stringify(editingOrderId));
    }, [cart, editingOrderId]);

    useEffect(() => {
        fetch('/api/menu')
            .then(res => res.json())
            .then(data => {
                setProducts(data.products);
                setToppings(data.toppings);
                setCategories(data.categories);
                if (data.categories.length > 0) setActiveCategory(data.categories[0].id);
            });

        fetch('/api/orders')
            .then(res => res.json())
            .then(data => {
                setOrders(data.orders);
                setActiveOrderIdOnPC(data.activeOrderId);
            });

        socket.on('new_order', (newOrder: Order) => {
            setOrders(prev => [newOrder, ...prev]);
        });

        socket.on('order_updated', ({ id, status, order }) => {
            setOrders(prev => prev.map(o => o.id === id ? (order || { ...o, status }) : o));
        });

        socket.on('order_deleted', ({ id }) => {
            setOrders(prev => prev.filter(o => o.id !== id));
        });

        socket.on('active_order_changed', (orderId) => {
            setActiveOrderIdOnPC(orderId);
        });

        return () => {
            socket.off('new_order');
            socket.off('order_updated');
            socket.off('order_deleted');
            socket.off('active_order_changed');
        };
    }, []);

    const setActiveOnPC = (id: number) => {
        socket.emit('set_active_order', id);
        setActiveOrderIdOnPC(id);
        setNotification('Đã chuyển hiển thị lên PC!');
        setTimeout(() => setNotification(null), 2000);
    };

    const updateStatus = async (id: number, status: string) => {
        await fetch(`/api/orders/${id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
        });
    };

    const deleteOrder = async (id: number) => {
        await fetch(`/api/orders/${id}`, {
            method: 'DELETE'
        });
        setConfirmingDeleteId(null);
    };

    const addToCart = () => {
        if (!selectedProduct) return;

        // Check if an identical item already exists in the cart
        const existingItemIndex = cart.findIndex(item =>
            item.id === selectedProduct.id &&
            item.selectedToppings.length === selectedToppings.length &&
            item.selectedToppings.every(t => selectedToppings.some(st => st.id === t.id))
        );

        if (existingItemIndex > -1) {
            // Increment quantity of existing item
            const newCart = [...cart];
            newCart[existingItemIndex] = {
                ...newCart[existingItemIndex],
                quantity: newCart[existingItemIndex].quantity + 1
            };
            setCart(newCart);
        } else {
            // Add as new item
            const discountPrice = selectedProduct.discounts && selectedProduct.discounts.length > 0
                ? (selectedProduct.discounts[0].type === 'percentage'
                    ? selectedProduct.price * (1 - selectedProduct.discounts[0].value / 100)
                    : Math.max(0, selectedProduct.price - selectedProduct.discounts[0].value))
                : selectedProduct.price;

            const discountedToppings = selectedToppings.map(t => {
                const discountToppingPrice = t.discounts && t.discounts.length > 0
                    ? (t.discounts[0].type === 'percentage'
                        ? t.price * (1 - t.discounts[0].value / 100)
                        : Math.max(0, t.price - t.discounts[0].value))
                    : t.price;
                return { ...t, price: discountToppingPrice };
            });

            const newItem: CartItem = {
                ...selectedProduct,
                price: discountPrice,
                quantity: 1,
                selectedToppings: discountedToppings
            };
            setCart([...cart, newItem]);
        }

        setSelectedProduct(null);
        setSelectedToppings([]);
    };

    const handleProductClick = (product: Product) => {
        const availableToppings = toppings.filter(t => product.topping_ids?.includes(t.id));
        if (availableToppings.length > 0) {
            setSelectedProduct(product);
            setSelectedToppings([]);
        } else {
            // Add to cart directly
            const discountPrice = product.discounts && product.discounts.length > 0
                ? (product.discounts[0].type === 'percentage'
                    ? product.price * (1 - product.discounts[0].value / 100)
                    : Math.max(0, product.price - product.discounts[0].value))
                : product.price;

            const newItem: CartItem = {
                ...product,
                price: discountPrice,
                quantity: 1,
                selectedToppings: []
            };
            setCart([...cart, newItem]);
            setNotification(`Đã thêm ${product.name}`);
            setTimeout(() => setNotification(null), 2000);
        }
    };

    const removeFromCart = (index: number) => {
        setCart(cart.filter((_, i) => i !== index));
    };

    const totalPrice = useMemo(() => {
        return cart.reduce((sum, item) => {
            const toppingPrice = item.selectedToppings.reduce((s, t) => s + t.price, 0);
            return sum + (item.price + toppingPrice) * item.quantity;
        }, 0);
    }, [cart]);

    const originalTotalPrice = useMemo(() => {
        return cart.reduce((sum, item) => {
            const product = products.find(p => p.id === item.id);
            const originalProductPrice = product ? product.price : item.price;
            const originalToppingPrice = item.selectedToppings.reduce((s, t) => {
                const topping = toppings.find(top => top.id === t.id);
                return s + (topping ? topping.price : t.price);
            }, 0);
            return sum + (originalProductPrice + originalToppingPrice) * item.quantity;
        }, 0);
    }, [cart, products, toppings]);

    const finalTotalPrice = useMemo(() => {
        if (manualDiscountType === 'percentage') {
            return Math.max(0, totalPrice * (1 - manualDiscount / 100));
        }
        return Math.max(0, totalPrice - manualDiscount);
    }, [totalPrice, manualDiscount, manualDiscountType]);

    // Broadcast draft update to other clients (e.g., PC View)
    useEffect(() => {
        socket.emit('draft_update', {
            items: cart.map(item => ({
                name: item.name,
                quantity: item.quantity,
                toppings: item.selectedToppings.map(t => t.name)
            })),
            totalPrice,
            finalTotalPrice,
            originalTotalPrice,
            manualDiscount,
            manualDiscountType,
            editingOrderId
        });
    }, [cart, totalPrice, finalTotalPrice, originalTotalPrice, manualDiscount, manualDiscountType, editingOrderId]);

    const submitOrder = async (method: 'cash' | 'qr') => {
        const orderData = {
            items: cart.map(item => ({
                id: item.id,
                quantity: item.quantity,
                price: item.price + item.selectedToppings.reduce((s, t) => s + t.price, 0),
                toppings: item.selectedToppings.map(t => t.id)
            })),
            totalPrice: finalTotalPrice,
            originalTotalPrice,
            manualDiscount,
            manualDiscountType,
            paymentMethod: method
        };

        const url = editingOrderId ? `/api/orders/${editingOrderId}` : '/api/orders';
        const res = await fetch(url, {
            method: editingOrderId ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });

        if (res.ok) {
            setCart([]);
            setManualDiscount(0);
            setManualDiscountType('fixed');
            setIsCartOpen(false);
            setEditingOrderId(null);
        }
    };

    const editOrder = (order: Order) => {
        const itemsToLoad: CartItem[] = order.items.map(item => {
            const product = products.find(p => p.name === item.name);
            const itemToppings = item.toppings.map(tName => toppings.find(t => t.name === tName)).filter(Boolean) as Topping[];
            return {
                ...(product || { id: 0, name: item.name, price: item.price, category_id: 0 }),
                quantity: item.quantity,
                selectedToppings: itemToppings
            };
        });
        setCart(itemsToLoad);
        setManualDiscount(order.manual_discount || 0);
        setManualDiscountType(order.manual_discount_type || 'fixed');
        setEditingOrderId(order.id);
        setActiveTab('order');
        setIsCartOpen(true);
    };

    return (
        <div className="flex flex-col h-screen max-w-6xl mx-auto p-8 relative bg-white shadow-xl overflow-hidden">
            {/* Header */}
            <header className="p-4 border-b border-stone-100 flex items-center justify-between sticky top-0 bg-white z-10">
                <button onClick={onBack} className="p-2 hover:bg-stone-100 rounded-full">
                    <ChevronRight className="rotate-180" size={20} />
                </button>
                <div className="flex bg-stone-100 p-1 rounded-xl">
                    <button
                        onClick={() => setActiveTab('order')}
                        className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-all", activeTab === 'order' ? "bg-white shadow-sm" : "text-stone-500")}
                    >
                        Order
                    </button>
                    <button
                        onClick={() => setActiveTab('manage')}
                        className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-all", activeTab === 'manage' ? "bg-white shadow-sm" : "text-stone-500")}
                    >
                        Quản lý
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-all", activeTab === 'history' ? "bg-white shadow-sm" : "text-stone-500")}
                    >
                        Lịch sử
                    </button>
                </div>
                <div className="w-8" />
            </header>

            {activeTab === 'order' ? (
                <>
                    {editingOrderId && (
                        <div className="bg-amber-50 p-2 text-center text-xs font-bold text-amber-800 flex justify-between items-center px-4">
                            <span>Đang sửa đơn STT #{getDailyOrderNumber(orders.find(o => o.id === editingOrderId)!, orders)}</span>
                            <button onClick={() => { setEditingOrderId(null); setCart([]); setManualDiscount(0); }} className="underline">Hủy</button>
                        </div>
                    )}
                    {/* Categories */}
                    <div class="flex flex-wrap gap-2 p-4">
                        {categories.map(cat => (
                            <button
                                key={cat.id}
                                onClick={() => setActiveCategory(cat.id)}
                                className={cn(
                                    "px-4 py-2 rounded-full whitespace-nowrap text-sm font-medium transition-all",
                                    activeCategory === cat.id
                                        ? "bg-stone-800 text-white"
                                        : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                                )}
                            >
                                {cat.name}
                            </button>
                        ))}
                    </div>

                    {/* Products Grid */}
                    <div className="overflow-y-auto p-4 grid grid-cols-2 gap-4 pb-24">
                        {products.filter(p => p.category_id === activeCategory).map(product => (
                            <motion.div
                                layoutId={`product-${product.id}`}
                                key={product.id}
                                onClick={() => handleProductClick(product)}
                                className="bg-stone-50 rounded-2xl p-3 border border-stone-100 flex flex-col gap-2 cursor-pointer active:scale-95 transition-transform"
                            >
                                {/* <div className="aspect-square bg-stone-200 rounded-xl overflow-hidden">
                  <img 
                    src={`https://picsum.photos/seed/${product.name}/300/300`} 
                    alt={product.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div> */}
                                <div>
                                    <p className="font-medium text-sm line-clamp-1">{product.name}</p>
                                    <div className="flex items-center gap-2">
                                        {product.discounts && product.discounts.length > 0 ? (
                                            <>
                                                <p className="text-emerald-600 text-xs font-bold">
                                                    {formatPrice(
                                                        product.discounts[0].type === 'percentage'
                                                            ? product.price * (1 - product.discounts[0].value / 100)
                                                            : Math.max(0, product.price - product.discounts[0].value)
                                                    )}
                                                </p>
                                                <p className="text-stone-400 text-[10px] line-through">{formatPrice(product.price)}</p>
                                            </>
                                        ) : (
                                            <p className="text-stone-500 text-xs">{formatPrice(product.price)}</p>
                                        )}
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    {/* Cart Bar */}
                    {cart.length > 0 && (
                        <div className="absolute bottom-0 left-0 right-0 p-4 bg-white border-t border-stone-100">
                            <button
                                onClick={() => setIsCartOpen(true)}
                                className="w-full bg-stone-800 text-white p-4 rounded-2xl flex items-center justify-between shadow-lg"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="bg-white/20 px-2 py-0.5 rounded text-sm">{cart.length}</div>
                                    <span className="font-medium">Xem giỏ hàng</span>
                                </div>
                                <span className="font-bold">{formatPrice(totalPrice)}</span>
                            </button>
                        </div>
                    )}
                </>
            ) : activeTab === 'manage' ? (
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {/* Draft Order Card */}
                    {cart.length > 0 && !editingOrderId && (
                        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200 border-dashed space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-amber-700">Đơn đang chọn...</span>
                                <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-full text-[10px] font-bold uppercase">Nháp</span>
                            </div>
                            <div className="text-xs text-amber-600">
                                {cart.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                            </div>
                            <button
                                onClick={() => { setActiveTab('order'); setIsCartOpen(true); }}
                                className="w-full bg-amber-600 text-white py-2 rounded-lg text-xs font-bold"
                            >
                                Tiếp tục chọn món
                            </button>
                        </div>
                    )}

                    {orders.filter(o => o.status !== 'completed').map(order => (
                        <div
                            key={order.id}
                            className={cn(
                                "bg-stone-50 rounded-2xl p-4 border border-stone-100 space-y-3",
                                editingOrderId === order.id && "border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/30"
                            )}
                        >
                            <div className="flex justify-between items-center">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-lg">STT #{getDailyOrderNumber(order, orders)}</span>
                                    {editingOrderId === order.id && (
                                        <span className="bg-amber-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Đang sửa</span>
                                    )}
                                </div>
                                <span className={cn(
                                    "px-2 py-1 rounded-full text-[10px] font-bold uppercase",
                                    order.status === 'pending' ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                                )}>
                                    {order.status === 'pending' ? 'Chờ TT' : 'Đã TT'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center">
                                <div className="text-xs text-stone-500">
                                    {order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                                </div>
                                <button
                                    onClick={() => setActiveOnPC(order.id)}
                                    className={cn(
                                        "flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all",
                                        activeOrderIdOnPC === order.id
                                            ? "bg-stone-800 text-white"
                                            : "bg-stone-100 text-stone-500 hover:bg-stone-200"
                                    )}
                                >
                                    <Monitor size={12} />
                                    {activeOrderIdOnPC === order.id ? 'Đang hiện PC' : 'Hiện PC'}
                                </button>
                            </div>
                            <div className="flex justify-between items-center pt-2 border-t border-stone-100">
                                <span className="text-xs font-bold text-stone-400 uppercase">Tổng tiền</span>
                                <div className="text-right">
                                    {order.manual_discount > 0 && (
                                        <p className="text-[10px] text-amber-600 font-medium">
                                            - {order.manual_discount_type === 'percentage'
                                                ? `${order.manual_discount}%`
                                                : formatPrice(order.manual_discount)}
                                        </p>
                                    )}
                                    <span className="text-lg font-bold text-stone-800">{formatPrice(order.total_price)}</span>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => editOrder(order)}
                                    className={cn(
                                        "flex-1 py-2 rounded-lg text-xs font-bold transition-colors",
                                        editingOrderId === order.id
                                            ? "bg-amber-600 text-white"
                                            : "bg-white border border-stone-200 text-stone-800"
                                    )}
                                >
                                    {editingOrderId === order.id ? 'Tiếp tục sửa' : 'Sửa'}
                                </button>
                                <button
                                    onClick={() => setConfirmingDeleteId(order.id)}
                                    className="flex-1 bg-red-50 text-red-600 border border-red-100 py-2 rounded-lg text-xs font-bold active:scale-95 transition-transform cursor-pointer"
                                >
                                    Hủy đơn
                                </button>
                                {order.status === 'pending' && (
                                    <button
                                        onClick={() => updateStatus(order.id, 'paid')}
                                        className="flex-1 bg-emerald-600 text-white py-2 rounded-lg text-xs font-bold"
                                    >
                                        Đã thanh toán
                                    </button>
                                )}
                                {order.status === 'paid' && (
                                    <button
                                        onClick={() => updateStatus(order.id, 'completed')}
                                        className="flex-1 bg-stone-800 text-white py-2 rounded-lg text-xs font-bold"
                                    >
                                        Hoàn thành
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                    {orders.filter(o => o.status !== 'completed').length === 0 && (
                        <div className="text-center py-12 text-stone-400">
                            <CheckCircle2 className="mx-auto mb-2 opacity-20" size={48} />
                            <p>Không có đơn hàng nào đang chờ</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    <h2 className="text-sm font-bold text-stone-400 uppercase tracking-widest mb-4">Lịch sử đơn hàng</h2>
                    {orders.filter(o => o.status === 'completed').map(order => (
                        <div key={order.id} className="bg-stone-50 rounded-2xl p-4 border border-stone-100 opacity-60">
                            <div className="flex justify-between items-center mb-2">
                                <span className="font-bold">STT #{getDailyOrderNumber(order, orders)}</span>
                                <span className="text-[10px] text-stone-400">{new Date(order.created_at).toLocaleTimeString()}</span>
                            </div>
                            <div className="text-xs text-stone-500 mb-2">
                                {order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                            </div>
                            <div className="flex justify-between items-end">
                                <div className="text-[10px] text-stone-400">
                                    {order.manual_discount > 0 && (
                                        <span>
                                            Giảm thêm: {order.manual_discount_type === 'percentage'
                                                ? `${order.manual_discount}%`
                                                : formatPrice(order.manual_discount)}
                                        </span>
                                    )}
                                </div>
                                <div className="text-right font-bold text-sm">
                                    {formatPrice(order.total_price)}
                                </div>
                            </div>
                        </div>
                    ))}
                    {orders.filter(o => o.status === 'completed').length === 0 && (
                        <div className="text-center py-12 text-stone-400">
                            <Clock className="mx-auto mb-2 opacity-20" size={48} />
                            <p>Chưa có đơn hàng hoàn thành</p>
                        </div>
                    )}
                </div>
            )}

            {/* Notification Toast */}
            <AnimatePresence>
                {notification && (
                    <motion.div
                        initial={{ y: -100, opacity: 0 }}
                        animate={{ y: 20, opacity: 1 }}
                        exit={{ y: -100, opacity: 0 }}
                        className="fixed top-0 left-1/2 -translate-x-1/2 z-[70] bg-stone-800 text-white px-6 py-3 rounded-full shadow-2xl font-bold text-sm whitespace-nowrap"
                    >
                        {notification}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Confirmation Modal for Deletion */}
            <AnimatePresence>
                {confirmingDeleteId !== null && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-6">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="bg-white w-full max-w-xs rounded-3xl p-6 shadow-2xl text-center"
                        >
                            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                                <Trash2 size={32} />
                            </div>
                            <h3 className="text-lg font-bold mb-2">Xác nhận hủy đơn?</h3>
                            <p className="text-stone-500 text-sm mb-6">Hành động này không thể hoàn tác.</p>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    onClick={() => setConfirmingDeleteId(null)}
                                    className="py-3 bg-stone-100 rounded-xl text-sm font-bold"
                                >
                                    Quay lại
                                </button>
                                <button
                                    onClick={() => deleteOrder(confirmingDeleteId)}
                                    className="py-3 bg-red-600 text-white rounded-xl text-sm font-bold"
                                >
                                    Hủy đơn
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Product Selection Modal */}
            <AnimatePresence>
                {selectedProduct && (
                    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm">
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            className="bg-white w-full max-w-md rounded-t-3xl p-6 max-h-[90vh] overflow-y-auto"
                        >
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h3 className="text-xl font-bold">{selectedProduct.name}</h3>
                                    <div className="flex items-center gap-2">
                                        {selectedProduct.discounts && selectedProduct.discounts.length > 0 ? (
                                            <>
                                                <p className="text-emerald-600 font-bold">
                                                    {formatPrice(
                                                        selectedProduct.discounts[0].type === 'percentage'
                                                            ? selectedProduct.price * (1 - selectedProduct.discounts[0].value / 100)
                                                            : Math.max(0, selectedProduct.price - selectedProduct.discounts[0].value)
                                                    )}
                                                </p>
                                                <p className="text-stone-400 text-sm line-through">{formatPrice(selectedProduct.price)}</p>
                                            </>
                                        ) : (
                                            <p className="text-stone-500">{formatPrice(selectedProduct.price)}</p>
                                        )}
                                    </div>
                                </div>
                                <button onClick={() => setSelectedProduct(null)} className="p-2 bg-stone-100 rounded-full">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="space-y-4">
                                <p className="font-medium text-sm uppercase tracking-wider text-stone-400">Chọn Topping</p>
                                <div className="grid grid-cols-1 gap-2">
                                    {toppings
                                        .filter(t => selectedProduct.topping_ids?.includes(t.id))
                                        .map(topping => {
                                            const isSelected = selectedToppings.some(t => t.id === topping.id);
                                            const discountToppingPrice = topping.discounts && topping.discounts.length > 0
                                                ? (topping.discounts[0].type === 'percentage'
                                                    ? topping.price * (1 - topping.discounts[0].value / 100)
                                                    : Math.max(0, topping.price - topping.discounts[0].value))
                                                : topping.price;

                                            return (
                                                <button
                                                    key={topping.id}
                                                    onClick={() => {
                                                        if (isSelected) {
                                                            setSelectedToppings(selectedToppings.filter(t => t.id !== topping.id));
                                                        } else {
                                                            setSelectedToppings([...selectedToppings, topping]);
                                                        }
                                                    }}
                                                    className={cn(
                                                        "flex items-center justify-between p-4 rounded-xl border transition-all",
                                                        isSelected ? "border-stone-800 bg-stone-50" : "border-stone-100"
                                                    )}
                                                >
                                                    <div className="flex flex-col items-start">
                                                        <span className="text-sm font-medium">{topping.name}</span>
                                                        {topping.discounts && topping.discounts.length > 0 && (
                                                            <span className="text-[10px] text-stone-400 line-through">{formatPrice(topping.price)}</span>
                                                        )}
                                                    </div>
                                                    <span className={cn("text-xs font-bold", topping.discounts && topping.discounts.length > 0 ? "text-emerald-600" : "text-stone-500")}>
                                                        +{formatPrice(discountToppingPrice)}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                </div>
                            </div>

                            <button
                                onClick={addToCart}
                                className="w-full bg-stone-800 text-white p-4 rounded-xl mt-8 font-bold"
                            >
                                Thêm vào giỏ - {formatPrice(
                                    (selectedProduct.discounts && selectedProduct.discounts.length > 0
                                        ? (selectedProduct.discounts[0].type === 'percentage'
                                            ? selectedProduct.price * (1 - selectedProduct.discounts[0].value / 100)
                                            : Math.max(0, selectedProduct.price - selectedProduct.discounts[0].value))
                                        : selectedProduct.price)
                                    + selectedToppings.reduce((s, t) => {
                                        const discountToppingPrice = t.discounts && t.discounts.length > 0
                                            ? (t.discounts[0].type === 'percentage'
                                                ? t.price * (1 - t.discounts[0].value / 100)
                                                : Math.max(0, t.price - t.discounts[0].value))
                                            : t.price;
                                        return s + discountToppingPrice;
                                    }, 0)
                                )}
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Cart Modal */}
            <AnimatePresence>
                {isCartOpen && (
                    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm">
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            className="bg-white w-full max-w-md rounded-t-3xl p-6 max-h-[90vh] flex flex-col"
                        >
                            <div className="flex justify-between items-center mb-6">
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-bold">Giỏ hàng của bạn</h3>
                                    {editingOrderId && <span className="text-xs text-amber-600 font-bold">Đang chỉnh sửa đơn hàng</span>}
                                </div>
                                <button onClick={() => setIsCartOpen(false)} className="p-2 bg-stone-100 rounded-full">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto space-y-4">
                                <button
                                    onClick={() => setIsCartOpen(false)}
                                    className="w-full py-3 border-2 border-dashed border-stone-200 rounded-xl text-stone-400 text-xs font-bold flex items-center justify-center gap-2 hover:border-stone-400 hover:text-stone-600 transition-all"
                                >
                                    <Plus size={14} />
                                    Thêm món mới vào đơn
                                </button>
                                {cart.map((item, idx) => (
                                    <div key={idx} className="flex justify-between items-start border-b border-stone-50 pb-4">
                                        <div className="flex-1">
                                            <p className="font-medium">{item.name}</p>
                                            {item.selectedToppings.length > 0 && (
                                                <p className="text-xs text-stone-400">
                                                    {item.selectedToppings.map(t => t.name).join(', ')}
                                                </p>
                                            )}
                                            <div className="flex items-center gap-3 mt-2">
                                                <button
                                                    onClick={() => {
                                                        if (item.quantity > 1) {
                                                            const newCart = [...cart];
                                                            newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity - 1 };
                                                            setCart(newCart);
                                                        } else {
                                                            removeFromCart(idx);
                                                        }
                                                    }}
                                                    className="w-6 h-6 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:bg-stone-200"
                                                >
                                                    <Minus size={12} />
                                                </button>
                                                <span className="text-sm font-bold w-4 text-center">{item.quantity}</span>
                                                <button
                                                    onClick={() => {
                                                        const newCart = [...cart];
                                                        newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity + 1 };
                                                        setCart(newCart);
                                                    }}
                                                    className="w-6 h-6 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 hover:bg-stone-200"
                                                >
                                                    <Plus size={12} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-2">
                                            <p className="font-bold text-sm">
                                                {formatPrice((item.price + item.selectedToppings.reduce((s, t) => s + t.price, 0)) * item.quantity)}
                                            </p>
                                            <button onClick={() => removeFromCart(idx)} className="text-red-500 p-1">
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-6 space-y-3">
                                <div className="p-4 bg-stone-50 rounded-2xl space-y-3">
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-stone-500">Tạm tính</span>
                                        <span className="font-medium text-stone-600">{formatPrice(totalPrice)}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-stone-500">Giảm giá thêm</span>
                                        <div className="flex items-center gap-2">
                                            <div className="flex bg-stone-100 rounded-lg p-0.5">
                                                <button
                                                    onClick={() => setManualDiscountType('fixed')}
                                                    className={cn(
                                                        "px-2 py-0.5 rounded-md text-[10px] font-bold transition-all",
                                                        manualDiscountType === 'fixed' ? "bg-white shadow-sm text-stone-800" : "text-stone-400"
                                                    )}
                                                >
                                                    đ
                                                </button>
                                                <button
                                                    onClick={() => setManualDiscountType('percentage')}
                                                    className={cn(
                                                        "px-2 py-0.5 rounded-md text-[10px] font-bold transition-all",
                                                        manualDiscountType === 'percentage' ? "bg-white shadow-sm text-stone-800" : "text-stone-400"
                                                    )}
                                                >
                                                    %
                                                </button>
                                            </div>
                                            <input
                                                type="number"
                                                value={manualDiscount || ''}
                                                onChange={e => setManualDiscount(Number(e.target.value))}
                                                className="w-20 p-1 text-right bg-white border border-stone-200 rounded-lg text-xs focus:ring-2 focus:ring-stone-800 outline-none"
                                                placeholder="0"
                                            />
                                            <span className="text-stone-400 text-xs w-4">
                                                {manualDiscountType === 'fixed' ? 'đ' : '%'}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="pt-3 border-t border-stone-200 flex justify-between items-center">
                                        <span className="font-bold">Tổng cộng</span>
                                        <span className="text-2xl font-bold text-stone-800">{formatPrice(finalTotalPrice)}</span>
                                    </div>
                                </div>

                                <button
                                    onClick={() => submitOrder('qr')}
                                    className="w-full py-5 bg-stone-800 text-white rounded-2xl hover:bg-stone-900 transition-all font-bold text-lg flex items-center justify-center gap-3 shadow-lg shadow-stone-200"
                                >
                                    <CheckCircle2 size={24} />
                                    Hoàn thành Order
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

// --- QR VIEW (DASHBOARD - READ ONLY) ---
function QRView({ onBack }: { onBack: () => void }) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [adminInfo, setadminInfo] = useState<AdminInfo[]>([]);
    const [draftOrder, setDraftOrder] = useState<any>(null);
    const [activeOrderId, setActiveOrderId] = useState<number | null>(null);

    useEffect(() => {
        fetch('/api/orders')
            .then(res => res.json())
            .then(data => {
                setOrders(data.orders);
                setActiveOrderId(data.activeOrderId);
            });

        fetch('/api/admin/admin_info')
            .then(res => res.json())
            .then(data => {
                setadminInfo(data);
            });

        socket.on('new_order', (newOrder: Order) => {
            setOrders(prev => [newOrder, ...prev]);
            setDraftOrder(null); // Clear draft when order is submitted
        });

        socket.on('order_updated', ({ id, status, order }) => {
            setOrders(prev => prev.map(o => o.id === id ? (order || { ...o, status }) : o));
            setDraftOrder(null); // Clear draft when order is updated
        });

        socket.on('order_deleted', ({ id }) => {
            setOrders(prev => prev.filter(o => o.id !== id));
        });

        socket.on('draft_updated', (data) => {
            setDraftOrder(data);
        });

        socket.on('active_order_changed', (id) => {
            setActiveOrderId(id);
        });

        return () => {
            socket.off('new_order');
            socket.off('order_updated');
            socket.off('order_deleted');
            socket.off('draft_updated');
            socket.off('active_order_changed');
        };
    }, []);

    const displayOrders = useMemo(() => {
        if (!draftOrder || !draftOrder.editingOrderId) return orders;
        return orders.map(o => o.id === draftOrder.editingOrderId
            ? {
                ...o,
                items: draftOrder.items,
                total_price: draftOrder.finalTotalPrice,
                manual_discount: draftOrder.manualDiscount,
                manual_discount_type: draftOrder.manualDiscountType
            }
            : o
        );
    }, [orders, draftOrder]);

    const pendingOrders = displayOrders.filter(o => o.status !== 'completed');

    const currentOrder = useMemo(() => {
        if (activeOrderId) {
            const selected = pendingOrders.find(o => o.id === activeOrderId);
            if (selected) return selected;
        }
        return pendingOrders[pendingOrders.length - 1]; // The oldest pending order
    }, [pendingOrders, activeOrderId]);

    const queueOrders = useMemo(() => {
        if (!currentOrder) return [];
        return pendingOrders.filter(o => o.id !== currentOrder.id).reverse();
    }, [pendingOrders, currentOrder]);

    const completedOrders = orders.filter(o => o.status === 'completed').slice(0, 10);
    const latestQROrder = useMemo(() => {
        // If there's an active order selected on PC, and it's a QR order, show it
        if (activeOrderId) {
            const active = displayOrders.find(o => o.id === activeOrderId && o.payment_method === 'qr' && o.status === 'pending');
            if (active) return active;
        }

        // Otherwise, show the most recent pending QR order
        const qrOrders = displayOrders.filter(o => o.payment_method === 'qr' && o.status === 'pending');
        if (qrOrders.length === 0) return null;

        // Sort by ID descending to get the newest
        return [...qrOrders].sort((a, b) => b.id - a.id)[0];
    }, [displayOrders, activeOrderId]);

    return (
        <div className="h-screen bg-stone-900 text-white flex overflow-hidden font-sans">
            {/* Right Side: QR & Completed */}
            <div className="w-[450px] bg-black/40 backdrop-blur-xl flex flex-col p-8">
                {/* QR Section */}
                <div className="flex-1 flex flex-col items-center justify-center text-center">
                    {latestQROrder ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="space-y-8"
                        >
                            <div className="space-y-2">
                                <h2 className="text-3xl font-serif italic">Quét để thanh toán</h2>
                            </div>
                            <div className="bg-white p-8 rounded-[3rem] shadow-[0_0_100px_rgba(255,255,255,0.1)]">
                                <img src={`https://img.vietqr.io/image/${adminInfo[0].bank_name || ''}-${adminInfo[0].bank_number || ''}-compact2.png?amount=${latestQROrder.total_price}&addInfo=Order so ${latestQROrder.id}&accountName=${adminInfo[0].name || ''}`} width={280} />
                            </div>
                            <p className="text-4xl font-bold">{formatPrice(latestQROrder.total_price)}</p>
                        </motion.div>
                    ) : (
                        <div className="space-y-4 opacity-20">
                            <QrCode size={120} className="mx-auto" />
                            <p className="text-xl font-serif italic">Chờ thanh toán QR...</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// --- PC VIEW (DASHBOARD - READ ONLY) ---
function PCView({ onBack }: { onBack: () => void }) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [adminInfo, setadminInfo] = useState<AdminInfo[]>([]);
    const [draftOrder, setDraftOrder] = useState<any>(null);
    const [activeOrderId, setActiveOrderId] = useState<number | null>(null);

    useEffect(() => {
        fetch('/api/orders')
            .then(res => res.json())
            .then(data => {
                setOrders(data.orders);
                setActiveOrderId(data.activeOrderId);
            });

        fetch('/api/admin/admin_info')
            .then(res => res.json())
            .then(data => {
                setadminInfo(data);
            });

        socket.on('new_order', (newOrder: Order) => {
            setOrders(prev => [newOrder, ...prev]);
            setDraftOrder(null); // Clear draft when order is submitted
        });

        socket.on('order_updated', ({ id, status, order }) => {
            setOrders(prev => prev.map(o => o.id === id ? (order || { ...o, status }) : o));
            setDraftOrder(null); // Clear draft when order is updated
        });

        socket.on('order_deleted', ({ id }) => {
            setOrders(prev => prev.filter(o => o.id !== id));
        });

        socket.on('draft_updated', (data) => {
            setDraftOrder(data);
        });

        socket.on('active_order_changed', (id) => {
            setActiveOrderId(id);
        });

        return () => {
            socket.off('new_order');
            socket.off('order_updated');
            socket.off('order_deleted');
            socket.off('draft_updated');
            socket.off('active_order_changed');
        };
    }, []);

    const displayOrders = useMemo(() => {
        if (!draftOrder || !draftOrder.editingOrderId) return orders;
        return orders.map(o => o.id === draftOrder.editingOrderId
            ? {
                ...o,
                items: draftOrder.items,
                total_price: draftOrder.finalTotalPrice,
                manual_discount: draftOrder.manualDiscount,
                manual_discount_type: draftOrder.manualDiscountType
            }
            : o
        );
    }, [orders, draftOrder]);

    const pendingOrders = displayOrders.filter(o => o.status !== 'completed');

    const currentOrder = useMemo(() => {
        if (activeOrderId) {
            const selected = pendingOrders.find(o => o.id === activeOrderId);
            if (selected) return selected;
        }
        return pendingOrders[pendingOrders.length - 1]; // The oldest pending order
    }, [pendingOrders, activeOrderId]);

    const queueOrders = useMemo(() => {
        if (!currentOrder) return [];
        return pendingOrders.filter(o => o.id !== currentOrder.id).reverse();
    }, [pendingOrders, currentOrder]);

    const completedOrders = orders.filter(o => o.status === 'completed').slice(0, 10);
    const latestQROrder = useMemo(() => {
        // If there's an active order selected on PC, and it's a QR order, show it
        if (activeOrderId) {
            const active = displayOrders.find(o => o.id === activeOrderId && o.payment_method === 'qr' && o.status === 'pending');
            if (active) return active;
        }

        // Otherwise, show the most recent pending QR order
        const qrOrders = displayOrders.filter(o => o.payment_method === 'qr' && o.status === 'pending');
        if (qrOrders.length === 0) return null;

        // Sort by ID descending to get the newest
        return [...qrOrders].sort((a, b) => b.id - a.id)[0];
    }, [displayOrders, activeOrderId]);

    return (
        <div className="h-screen bg-stone-900 text-white flex overflow-hidden font-sans">
            {/* Left Side: Active Order & Queue */}
            <div className="flex-1 flex flex-col p-8 border-r border-white/10">
                <div className="flex justify-between items-end mb-12">
                    <div>
                        <h1 className="text-6xl font-serif italic mb-2">Đang thực hiện</h1>
                        <p className="text-stone-500 uppercase tracking-widest font-bold text-sm">Current Order</p>
                    </div>
                    <button onClick={onBack} className="text-stone-700 hover:text-stone-500 transition-colors">
                        <Settings size={24} />
                    </button>
                </div>

                <div className="flex-1 flex flex-col gap-8 overflow-hidden">
                    {/* Current Order - Extra Large */}
                    <AnimatePresence mode="wait">
                        {currentOrder ? (
                            <motion.div
                                key={currentOrder.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className={cn(
                                    "p-12 rounded-[3rem] border-4 flex flex-col justify-between min-h-[450px] shadow-[0_0_50px_rgba(0,0,0,0.3)]",
                                    currentOrder.status === 'paid'
                                        ? "bg-emerald-500/20 border-emerald-500"
                                        : "bg-white/5 border-white/20"
                                )}
                            >
                                <div>
                                    <div className="flex justify-between items-start mb-10">
                                        <div className="flex flex-col">
                                            <span className="text-stone-500 uppercase tracking-widest font-bold text-xl mb-2">Chi tiết đơn hàng</span>
                                        </div>
                                        <div className={cn(
                                            "px-8 py-3 rounded-full text-xl font-bold uppercase tracking-widest",
                                            currentOrder.status === 'paid' ? "bg-emerald-500 text-white shadow-[0_0_30px_rgba(16,185,129,0.5)]" : "bg-amber-500 text-white"
                                        )}>
                                            {currentOrder.status === 'paid' ? 'Đã thanh toán' : 'Chờ thanh toán'}
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        {currentOrder.items.map((item, i) => (
                                            <div key={i} className="flex items-center justify-between">
                                                <div className="flex items-baseline gap-4">
                                                    <span className="text-2xl font-bold text-stone-500">{item.quantity}x</span>
                                                    <div className="flex flex-col">
                                                        <span className="text-3xl font-medium">{item.name}</span>
                                                        {item.toppings.length > 0 && (
                                                            <span className="text-lg text-stone-400 mt-0.5">{item.toppings.join(', ')}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <span className="text-2xl font-bold text-stone-600">{formatPrice(item.price * item.quantity)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div className="mt-12 pt-8 border-t border-white/10 flex justify-between items-end">
                                    <div className="flex flex-col">
                                        <span className="text-stone-500 uppercase tracking-widest font-bold text-lg">Hình thức</span>
                                        <span className="text-4xl font-bold">Mang đi</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-stone-500 uppercase tracking-widest font-bold text-lg">Tổng cộng</span>
                                        {currentOrder.manual_discount > 0 && (
                                            <p className="text-lg text-amber-600 font-medium">
                                                - {currentOrder.manual_discount_type === 'percentage'
                                                    ? `${currentOrder.manual_discount}%`
                                                    : formatPrice(currentOrder.manual_discount)} (Giảm thêm)
                                            </p>
                                        )}
                                        {currentOrder.original_total_price && currentOrder.original_total_price > currentOrder.total_price && (
                                            <p className="text-2xl text-stone-500 line-through opacity-50">{formatPrice(currentOrder.original_total_price)}</p>
                                        )}
                                        <p className="text-7xl font-black">{formatPrice(currentOrder.total_price)}</p>
                                    </div>
                                </div>
                            </motion.div>
                        ) : (
                            <div className="flex-1 flex items-center justify-center opacity-10">
                                <p className="text-4xl font-serif italic">Sẵn sàng nhận đơn...</p>
                            </div>
                        )}
                    </AnimatePresence>

                    {/* New Draft Order - Show when staff is picking items for a new order */}
                    {draftOrder && !draftOrder.editingOrderId && draftOrder.items.length > 0 && (
                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="p-8 rounded-[2rem] bg-amber-500/10 border-2 border-dashed border-amber-500/50"
                        >
                            <div className="flex justify-between items-center mb-4">
                                <span className="text-amber-500 font-bold uppercase tracking-widest text-sm">Đang chọn món...</span>
                                <div className="text-right">
                                    {draftOrder.manualDiscount > 0 && (
                                        <p className="text-xs text-amber-600 font-medium">
                                            - {draftOrder.manualDiscountType === 'percentage'
                                                ? `${draftOrder.manualDiscount}%`
                                                : formatPrice(draftOrder.manualDiscount)}
                                        </p>
                                    )}
                                    {draftOrder.originalTotalPrice && draftOrder.originalTotalPrice > draftOrder.finalTotalPrice && (
                                        <span className="text-sm text-amber-500/50 line-through mr-2">{formatPrice(draftOrder.originalTotalPrice)}</span>
                                    )}
                                    <span className="text-2xl font-bold text-amber-500">{formatPrice(draftOrder.finalTotalPrice || draftOrder.totalPrice)}</span>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-4">
                                {draftOrder.items.map((item: any, i: number) => (
                                    <div key={i} className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-full border border-white/10">
                                        <span className="font-bold text-amber-500">{item.quantity}x</span>
                                        <span className="text-sm">{item.name}</span>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {/* Queue - Smaller List */}
                    {queueOrders.length > 0 && (
                        <div className="mt-8">
                            <h3 className="text-stone-500 uppercase tracking-widest font-bold text-sm mb-6">Hàng chờ ({queueOrders.length})</h3>
                            <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar">
                                <AnimatePresence mode="popLayout">
                                    {queueOrders.map(order => (
                                        <motion.div
                                            layout
                                            initial={{ opacity: 0, scale: 0.8 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            exit={{ opacity: 0, scale: 0.8 }}
                                            key={order.id}
                                            className="flex-shrink-0 w-48 p-6 bg-white/5 border border-white/10 rounded-3xl flex flex-col items-center gap-2"
                                        >
                                            <div className="text-stone-500 text-xs font-bold uppercase mb-2">Đang chờ</div>
                                            <div className="text-xs text-center text-stone-400 line-clamp-2">
                                                {order.items.map(i => i.name).join(', ')}
                                            </div>
                                            <div className={cn(
                                                "w-2 h-2 rounded-full mt-2",
                                                order.status === 'paid' ? "bg-emerald-500" : "bg-amber-500"
                                            )} />
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Right Side: QR & Completed */}
            <div className="w-[450px] bg-black/40 backdrop-blur-xl flex flex-col p-8">
                {/* QR Section */}
                <div className="flex-1 flex flex-col items-center justify-center text-center">
                    {latestQROrder ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="space-y-8"
                        >
                            <div className="space-y-2">
                                <h2 className="text-3xl font-serif italic">Quét để thanh toán</h2>
                            </div>
                            <div className="bg-white p-8 rounded-[3rem] shadow-[0_0_100px_rgba(255,255,255,0.1)]">
                                <img src={`https://img.vietqr.io/image/${adminInfo[0].bank_name || ''}-${adminInfo[0].bank_number || ''}-compact2.png?amount=${latestQROrder.total_price}&addInfo=Order so ${latestQROrder.id}&accountName=${adminInfo[0].name || ''}`} width={280} />
                            </div>
                            <p className="text-4xl font-bold">{formatPrice(latestQROrder.total_price)}</p>
                        </motion.div>
                    ) : (
                        <div className="space-y-4 opacity-20">
                            <QrCode size={120} className="mx-auto" />
                            <p className="text-xl font-serif italic">Chờ thanh toán QR...</p>
                        </div>
                    )}
                </div>

                {/* Completed Section */}
                <div className="mt-auto pt-8 border-t border-white/10">
                    <h3 className="text-stone-500 uppercase tracking-widest font-bold text-xs mb-6">Mời khách nhận món</h3>
                    <div className="flex flex-wrap gap-4">
                        {completedOrders.map(order => (
                            <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                key={order.id}
                                className="min-w-[120px] h-14 px-6 rounded-full bg-emerald-500 flex items-center justify-center text-sm font-bold shadow-[0_0_30px_rgba(16,185,129,0.3)] text-white"
                            >
                                Xong: {order.items[0]?.name}
                            </motion.div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

// --- ADMIN VIEW (REVENUE & MENU) ---
function AdminView({ onBack }: { onBack: () => void }) {
    const [activeTab, setActiveTab] = useState<'stats' | 'menu' | 'adminInfo' | 'toppings' | 'discounts'>('stats');
    const [stats, setStats] = useState<any>(null);
    const [detailedStats, setDetailedStats] = useState<any>(null);
    const [categories, setCategories] = useState<Category[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [toppings, setToppings] = useState<Topping[]>([]);
    const [discounts, setDiscounts] = useState<Discount[]>([]);
    const [adminInfo, setAdminInfo] = useState<AdminInfo[]>([]);


    const [newProduct, setNewProduct] = useState({ name: '', price: 0, category_id: 0, topping_ids: [] as number[] });
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);

    const [newTopping, setNewTopping] = useState({ name: '', price: 0 });
    const [editingTopping, setEditingTopping] = useState<Topping | null>(null);

    const [newDiscount, setNewDiscount] = useState({ name: '', type: 'percentage' as 'percentage' | 'fixed', value: 0, is_active: 1 });
    const [editingDiscount, setEditingDiscount] = useState<Discount | null>(null);
    const [discountProducts, setDiscountProducts] = useState<number[]>([]);
    const [discountToppings, setDiscountToppings] = useState<number[]>([]);
    const [editingAdmin, setEditingAdmin] = useState<AdminInfo | null>(null);

    const [notification, setNotification] = useState<string | null>(null);

    const fetchData = async () => {
        const [revRes, menuRes, statsRes, discRes, adminRes] = await Promise.all([
            fetch('/api/revenue'),
            fetch('/api/menu'),
            fetch('/api/admin/stats'),
            fetch('/api/admin/discounts'),
            fetch('/api/admin/admin_info')
        ]);

        const revData = await revRes.json();
        const menuData = await menuRes.json();
        const statsData = await statsRes.json();
        const discData = await discRes.json();
        const adminData = await adminRes.json();

        setStats(revData);
        setCategories(menuData.categories);
        setProducts(menuData.products);
        setToppings(menuData.toppings);
        setDiscounts(discData);
        setDetailedStats(statsData);
        setAdminInfo(adminData);

        if (menuData.categories.length > 0 && newProduct.category_id === 0) {
            setNewProduct(p => ({ ...p, category_id: menuData.categories[0].id }));
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const addProduct = async () => {
        if (!newProduct.name || newProduct.price <= 0) return;
        await fetch('/api/admin/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newProduct)
        });
        setNewProduct({ name: '', price: 0, category_id: categories[0]?.id || 0, topping_ids: [] });
        setNotification('Đã thêm món!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const updateProduct = async () => {
        if (!editingProduct) return;
        await fetch(`/api/admin/products/${editingProduct.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(editingProduct)
        });
        setEditingProduct(null);
        setNotification('Đã cập nhật món!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const deleteProduct = async (id: number) => {
        const res = await fetch(`/api/admin/products/${id}`, { method: 'DELETE' });
        if (res.ok) {
            setNotification('Đã xóa món!');
            fetchData();
        } else {
            const data = await res.json();
            setNotification(data.error || 'Lỗi khi xóa món');
        }
        setTimeout(() => setNotification(null), 3000);
    };

    const addTopping = async () => {
        if (!newTopping.name || newTopping.price <= 0) return;
        await fetch('/api/admin/toppings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newTopping)
        });
        setNewTopping({ name: '', price: 0 });
        setNotification('Đã thêm topping!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const updateTopping = async () => {
        if (!editingTopping) return;
        await fetch(`/api/admin/toppings/${editingTopping.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(editingTopping)
        });
        setEditingTopping(null);
        setNotification('Đã cập nhật topping!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const addDiscount = async () => {
        if (!newDiscount.name || newDiscount.value <= 0) return;
        await fetch('/api/admin/discounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newDiscount)
        });
        setNewDiscount({ name: '', type: 'percentage', value: 0, is_active: 1 });
        setNotification('Đã thêm chương trình giảm giá!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const updateDiscount = async () => {
        if (!editingDiscount) return;
        await fetch(`/api/admin/discounts/${editingDiscount.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(editingDiscount)
        });
        setEditingDiscount(null);
        setNotification('Đã cập nhật chương trình giảm giá!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const updateAdminInfo = async () => {
        if (!editingAdmin) return;
        await fetch(`/api/admin/admin_info/${editingAdmin.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(editingAdmin)
        });
        setEditingAdmin(null);
        setNotification('Đã cập nhật thông tin ngân hàng!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    const applyDiscountToProducts = async (discountId: number) => {
        await Promise.all([
            fetch(`/api/admin/discounts/${discountId}/products`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ product_ids: discountProducts })
            }),
            fetch(`/api/admin/discounts/${discountId}/toppings`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topping_ids: discountToppings })
            })
        ]);
        setNotification('Đã áp dụng giảm giá!');
        fetchData();
        setTimeout(() => setNotification(null), 3000);
    };

    return (
        <div className="max-w-6xl mx-auto p-8 relative">
            {/* Notification Toast */}
            <AnimatePresence>
                {notification && (
                    <motion.div
                        initial={{ y: -100, opacity: 0 }}
                        animate={{ y: 20, opacity: 1 }}
                        exit={{ y: -100, opacity: 0 }}
                        className="fixed top-0 left-1/2 -translate-x-1/2 z-[70] bg-stone-800 text-white px-6 py-3 rounded-full shadow-2xl font-bold text-sm whitespace-nowrap"
                    >
                        {notification}
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="flex items-center justify-between mb-8">
                <button onClick={onBack} className="p-3 bg-white rounded-2xl border border-stone-200 shadow-sm">
                    <ChevronRight className="rotate-180" size={24} />
                </button>
                <h1 className="text-3xl font-serif italic">Quản trị hệ thống</h1>
                <div className="w-12" />
            </div>

            {/* Tabs */}
            <div class="flex flex-wrap gap-4 mb-8 bg-stone-100 p-1 rounded-2xl max-w-full">
                <button
                    onClick={() => setActiveTab('stats')}
                    className={cn(
                        "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
                        activeTab === 'stats' ? "bg-white shadow-sm text-stone-800" : "text-stone-500 hover:text-stone-700"
                    )}
                >
                    <BarChart3 size={16} /> Thống kê
                </button>
                <button
                    onClick={() => setActiveTab('menu')}
                    className={cn(
                        "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
                        activeTab === 'menu' ? "bg-white shadow-sm text-stone-800" : "text-stone-500 hover:text-stone-700"
                    )}
                >
                    <Package size={16} /> Thực đơn
                </button>
                <button
                    onClick={() => setActiveTab('toppings')}
                    className={cn(
                        "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
                        activeTab === 'toppings' ? "bg-white shadow-sm text-stone-800" : "text-stone-500 hover:text-stone-700"
                    )}
                >
                    <Plus size={16} /> Toppings
                </button>
                <button
                    onClick={() => setActiveTab('discounts')}
                    className={cn(
                        "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
                        activeTab === 'discounts' ? "bg-white shadow-sm text-stone-800" : "text-stone-500 hover:text-stone-700"
                    )}
                >
                    <TrendingUp size={16} /> Giảm giá
                </button>
                <button
                    onClick={() => setActiveTab('adminInfo')}
                    className={cn(
                        "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
                        activeTab === 'adminInfo' ? "bg-white shadow-sm text-stone-800" : "text-stone-500 hover:text-stone-700"
                    )}
                >
                    <Package size={16} /> Bank Infos
                </button>
            </div>

            {activeTab === 'stats' && (
                <div className="space-y-12">
                    {/* Stats Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100">
                            <div className="flex items-center gap-3 text-stone-400 mb-2">
                                <TrendingUp size={18} />
                                <span className="text-xs font-bold uppercase tracking-wider">Tổng doanh thu</span>
                            </div>
                            <p className="text-2xl font-bold">{formatPrice(stats?.total_revenue || 0)}</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100">
                            <div className="flex items-center gap-3 text-stone-400 mb-2">
                                <LayoutDashboard size={18} />
                                <span className="text-xs font-bold uppercase tracking-wider">Tổng đơn hàng</span>
                            </div>
                            <p className="text-2xl font-bold">{stats?.total_orders || 0}</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100">
                            <div className="flex items-center gap-3 text-emerald-500 mb-2">
                                <CheckCircle2 size={18} />
                                <span className="text-xs font-bold uppercase tracking-wider">Đã hoàn thành</span>
                            </div>
                            <p className="text-2xl font-bold">{formatPrice(stats?.completed_revenue || 0)}</p>
                        </div>
                    </div>

                    {/* Charts */}
                    <div className="grid grid-cols-1 gap-8">
                        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-stone-100">
                            <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
                                <Calendar className="text-stone-400" /> Doanh thu 30 ngày gần nhất
                            </h3>
                            <div className="h-[300px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={detailedStats?.daily?.slice().reverse() || []}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                                        <XAxis
                                            dataKey="date"
                                            tick={{ fontSize: 10 }}
                                            tickFormatter={(val) => format(parseISO(val), 'dd/MM')}
                                        />
                                        <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `${val / 1000}k`} />
                                        <Tooltip
                                            formatter={(val: number) => [formatPrice(val), 'Doanh thu']}
                                            labelFormatter={(label) => format(parseISO(label), 'dd/MM/yyyy')}
                                        />
                                        <Bar dataKey="revenue" fill="#292524" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-stone-100">
                                <h3 className="text-lg font-bold mb-6">Doanh thu theo tháng</h3>
                                <div className="h-[250px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={detailedStats?.monthly?.slice().reverse() || []}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                                            <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                                            <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `${val / 1000}k`} />
                                            <Tooltip formatter={(val: number) => [formatPrice(val), 'Doanh thu']} />
                                            <Line type="monotone" dataKey="revenue" stroke="#292524" strokeWidth={2} dot={{ r: 4 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                            <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-stone-100">
                                <h3 className="text-lg font-bold mb-6">Doanh thu theo tuần</h3>
                                <div className="h-[250px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={detailedStats?.weekly?.slice().reverse() || []}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                                            <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                                            <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `${val / 1000}k`} />
                                            <Tooltip formatter={(val: number) => [formatPrice(val), 'Doanh thu']} />
                                            <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-stone-100">
                            <h3 className="text-lg font-bold mb-6">Doanh thu theo năm</h3>
                            <div className="h-[250px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={detailedStats?.yearly?.slice().reverse() || []}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                                        <XAxis dataKey="year" tick={{ fontSize: 10 }} />
                                        <YAxis tick={{ fontSize: 10 }} tickFormatter={(val) => `${val / 1000}k`} />
                                        <Tooltip formatter={(val: number) => [formatPrice(val), 'Doanh thu']} />
                                        <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'menu' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    {/* Add/Edit Product Form */}
                    <div className="lg:col-span-1 space-y-6">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            {editingProduct ? <Edit2 className="text-amber-500" /> : <Plus className="text-stone-400" />}
                            {editingProduct ? 'Sửa món ăn' : 'Thêm món mới'}
                        </h2>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 space-y-4 sticky top-8">
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Tên món</label>
                                <input
                                    type="text"
                                    value={editingProduct ? editingProduct.name : newProduct.name}
                                    onChange={e => editingProduct
                                        ? setEditingProduct({ ...editingProduct, name: e.target.value })
                                        : setNewProduct({ ...newProduct, name: e.target.value })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: Trà Sữa Ô Long"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Giá bán</label>
                                <input
                                    type="number"
                                    value={editingProduct ? editingProduct.price : newProduct.price}
                                    onChange={e => editingProduct
                                        ? setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                                        : setNewProduct({ ...newProduct, price: Number(e.target.value) })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Danh mục</label>
                                <select
                                    value={editingProduct ? editingProduct.category_id : newProduct.category_id}
                                    onChange={e => editingProduct
                                        ? setEditingProduct({ ...editingProduct, category_id: Number(e.target.value) })
                                        : setNewProduct({ ...newProduct, category_id: Number(e.target.value) })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                >
                                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-xs font-bold text-stone-400 uppercase block">Toppings áp dụng</label>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => {
                                                const allIds = toppings.map(t => t.id);
                                                if (editingProduct) setEditingProduct({ ...editingProduct, topping_ids: allIds });
                                                else setNewProduct({ ...newProduct, topping_ids: allIds });
                                            }}
                                            className="text-[10px] font-bold text-emerald-600 hover:underline"
                                        >
                                            Chọn hết
                                        </button>
                                        <button
                                            onClick={() => {
                                                if (editingProduct) setEditingProduct({ ...editingProduct, topping_ids: [] });
                                                else setNewProduct({ ...newProduct, topping_ids: [] });
                                            }}
                                            className="text-[10px] font-bold text-red-600 hover:underline"
                                        >
                                            Bỏ hết
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {toppings.map(t => {
                                        const currentIds = editingProduct ? (editingProduct.topping_ids || []) : (newProduct.topping_ids || []);
                                        const isSelected = currentIds.includes(t.id);
                                        return (
                                            <button
                                                key={t.id}
                                                onClick={() => {
                                                    const newIds = isSelected
                                                        ? currentIds.filter(id => id !== t.id)
                                                        : [...currentIds, t.id];

                                                    if (editingProduct) {
                                                        setEditingProduct({ ...editingProduct, topping_ids: newIds });
                                                    } else {
                                                        setNewProduct({ ...newProduct, topping_ids: newIds });
                                                    }
                                                }}
                                                className={cn(
                                                    "px-3 py-1 rounded-full text-[10px] font-bold transition-all border",
                                                    isSelected
                                                        ? "bg-stone-800 text-white border-stone-800"
                                                        : "bg-white text-stone-400 border-stone-200 hover:border-stone-400"
                                                )}
                                            >
                                                {t.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="flex gap-2">
                                {editingProduct && (
                                    <button
                                        onClick={() => setEditingProduct(null)}
                                        className="flex-1 bg-stone-100 text-stone-600 p-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                                    >
                                        Hủy
                                    </button>
                                )}
                                <button
                                    onClick={editingProduct ? updateProduct : addProduct}
                                    className={cn(
                                        "flex-[2] p-4 rounded-xl font-bold transition-colors",
                                        editingProduct ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-stone-800 text-white hover:bg-stone-900"
                                    )}
                                >
                                    {editingProduct ? 'Cập nhật' : 'Thêm vào Menu'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Product List */}
                    <div className="lg:col-span-2 space-y-6">
                        <h2 className="text-xl font-bold">Danh sách món ({products.length})</h2>
                        <div className="bg-white rounded-[2.5rem] shadow-sm border border-stone-100 overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-stone-50 border-b border-stone-100">
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Tên món</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Danh mục</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Giá</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase text-right">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.map(product => (
                                        <tr key={product.id} className="border-b border-stone-50 hover:bg-stone-50/50 transition-colors">
                                            <td className="p-4 font-medium">{product.name}</td>
                                            <td className="p-4">
                                                <span className="text-xs bg-stone-100 px-2 py-1 rounded-full text-stone-600">
                                                    {categories.find(c => c.id === product.category_id)?.name}
                                                </span>
                                            </td>
                                            <td className="p-4 font-bold">{formatPrice(product.price)}</td>
                                            <td className="p-4 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => setEditingProduct(product)}
                                                        className="p-2 text-stone-400 hover:text-amber-500 transition-colors"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button
                                                        onClick={() => {
                                                            if (confirm('Bạn có chắc chắn muốn xóa món này?')) {
                                                                deleteProduct(product.id);
                                                            }
                                                        }}
                                                        className="p-2 text-stone-400 hover:text-red-500 transition-colors"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'toppings' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    {/* Add/Edit Topping Form */}
                    <div className="lg:col-span-1 space-y-6">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            {editingTopping ? <Edit2 className="text-amber-500" /> : <Plus className="text-stone-400" />}
                            {editingTopping ? 'Sửa Topping' : 'Thêm Topping'}
                        </h2>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 space-y-4 sticky top-8">
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Tên Topping</label>
                                <input
                                    type="text"
                                    value={editingTopping ? editingTopping.name : newTopping.name}
                                    onChange={e => editingTopping
                                        ? setEditingTopping({ ...editingTopping, name: e.target.value })
                                        : setNewTopping({ ...newTopping, name: e.target.value })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: Trân Châu Trắng"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Giá thêm</label>
                                <input
                                    type="number"
                                    value={editingTopping ? editingTopping.price : newTopping.price}
                                    onChange={e => editingTopping
                                        ? setEditingTopping({ ...editingTopping, price: Number(e.target.value) })
                                        : setNewTopping({ ...newTopping, price: Number(e.target.value) })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                />
                            </div>
                            <div className="flex gap-2">
                                {editingTopping && (
                                    <button
                                        onClick={() => setEditingTopping(null)}
                                        className="flex-1 bg-stone-100 text-stone-600 p-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                                    >
                                        Hủy
                                    </button>
                                )}
                                <button
                                    onClick={editingTopping ? updateTopping : addTopping}
                                    className={cn(
                                        "flex-[2] p-4 rounded-xl font-bold transition-colors",
                                        editingTopping ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-stone-800 text-white hover:bg-stone-900"
                                    )}
                                >
                                    {editingTopping ? 'Cập nhật' : 'Thêm Topping'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Topping List */}
                    <div className="lg:col-span-2 space-y-6">
                        <h2 className="text-xl font-bold">Danh sách Toppings ({toppings.length})</h2>
                        <div className="bg-white rounded-[2.5rem] shadow-sm border border-stone-100 overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-stone-50 border-b border-stone-100">
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Tên Topping</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Giá</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase text-right">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {toppings.map(topping => (
                                        <tr key={topping.id} className="border-b border-stone-50 hover:bg-stone-50/50 transition-colors">
                                            <td className="p-4 font-medium">{topping.name}</td>
                                            <td className="p-4 font-bold">{formatPrice(topping.price)}</td>
                                            <td className="p-4 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => setEditingTopping(topping)}
                                                        className="p-2 text-stone-400 hover:text-amber-500 transition-colors"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button
                                                        onClick={async () => {
                                                            if (confirm('Xóa topping này?')) {
                                                                const res = await fetch(`/api/admin/toppings/${topping.id}`, { method: 'DELETE' });
                                                                if (res.ok) {
                                                                    setNotification('Đã xóa topping!');
                                                                    fetchData();
                                                                } else {
                                                                    const data = await res.json();
                                                                    setNotification(data.error || 'Lỗi khi xóa topping');
                                                                }
                                                                setTimeout(() => setNotification(null), 3000);
                                                            }
                                                        }}
                                                        className="p-2 text-stone-400 hover:text-red-500 transition-colors"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'discounts' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    {/* Add/Edit Discount Form */}
                    <div className="lg:col-span-1 space-y-6">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            {editingDiscount ? <Edit2 className="text-amber-500" /> : <Plus className="text-stone-400" />}
                            {editingDiscount ? 'Sửa chương trình' : 'Thêm giảm giá'}
                        </h2>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 space-y-4 sticky top-8">
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Tên chương trình</label>
                                <input
                                    type="text"
                                    value={editingDiscount ? editingDiscount.name : newDiscount.name}
                                    onChange={e => editingDiscount
                                        ? setEditingDiscount({ ...editingDiscount, name: e.target.value })
                                        : setNewDiscount({ ...newDiscount, name: e.target.value })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: Giảm giá hè"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Loại</label>
                                    <select
                                        value={editingDiscount ? editingDiscount.type : newDiscount.type}
                                        onChange={e => editingDiscount
                                            ? setEditingDiscount({ ...editingDiscount, type: e.target.value as any })
                                            : setNewDiscount({ ...newDiscount, type: e.target.value as any })
                                        }
                                        className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    >
                                        <option value="percentage">%</option>
                                        <option value="fixed">Tiền mặt</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Giá trị</label>
                                    <input
                                        type="number"
                                        value={editingDiscount ? editingDiscount.value : newDiscount.value}
                                        onChange={e => editingDiscount
                                            ? setEditingDiscount({ ...editingDiscount, value: Number(e.target.value) })
                                            : setNewDiscount({ ...newDiscount, value: Number(e.target.value) })
                                        }
                                        className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="discount_active"
                                    checked={editingDiscount ? editingDiscount.is_active === 1 : newDiscount.is_active === 1}
                                    onChange={e => {
                                        const val = e.target.checked ? 1 : 0;
                                        if (editingDiscount) setEditingDiscount({ ...editingDiscount, is_active: val });
                                        else setNewDiscount({ ...newDiscount, is_active: val });
                                    }}
                                    className="rounded border-stone-300 text-stone-800 focus:ring-stone-500"
                                />
                                <label htmlFor="discount_active" className="text-sm font-medium text-stone-600 cursor-pointer">
                                    Đang hoạt động
                                </label>
                            </div>

                            {editingDiscount && (
                                <div className="pt-4 border-t border-stone-100 space-y-4">
                                    <div>
                                        <label className="text-xs font-bold text-stone-400 uppercase mb-2 block">Áp dụng cho món</label>
                                        <div className="max-h-[150px] overflow-y-auto space-y-2 p-2 bg-stone-50 rounded-xl">
                                            {products.map(p => (
                                                <label key={p.id} className="flex items-center gap-2 text-sm cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={discountProducts.includes(p.id)}
                                                        onChange={e => {
                                                            if (e.target.checked) setDiscountProducts([...discountProducts, p.id]);
                                                            else setDiscountProducts(discountProducts.filter(id => id !== p.id));
                                                        }}
                                                        className="rounded border-stone-300 text-stone-800 focus:ring-stone-500"
                                                    />
                                                    {p.name}
                                                </label>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-stone-400 uppercase mb-2 block">Áp dụng cho Toppings</label>
                                        <div className="max-h-[150px] overflow-y-auto space-y-2 p-2 bg-stone-50 rounded-xl">
                                            {toppings.map(t => (
                                                <label key={t.id} className="flex items-center gap-2 text-sm cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={discountToppings.includes(t.id)}
                                                        onChange={e => {
                                                            if (e.target.checked) setDiscountToppings([...discountToppings, t.id]);
                                                            else setDiscountToppings(discountToppings.filter(id => id !== t.id));
                                                        }}
                                                        className="rounded border-stone-300 text-stone-800 focus:ring-stone-500"
                                                    />
                                                    {t.name}
                                                </label>
                                            ))}
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => applyDiscountToProducts(editingDiscount.id)}
                                        className="w-full bg-emerald-500 text-white p-3 rounded-xl font-bold text-xs hover:bg-emerald-600 transition-colors"
                                    >
                                        Lưu áp dụng
                                    </button>
                                </div>
                            )}

                            <div className="flex gap-2">
                                {editingDiscount && (
                                    <button
                                        onClick={() => { setEditingDiscount(null); setDiscountProducts([]); }}
                                        className="flex-1 bg-stone-100 text-stone-600 p-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                                    >
                                        Hủy
                                    </button>
                                )}
                                <button
                                    onClick={editingDiscount ? updateDiscount : addDiscount}
                                    className={cn(
                                        "flex-[2] p-4 rounded-xl font-bold transition-colors",
                                        editingDiscount ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-stone-800 text-white hover:bg-stone-900"
                                    )}
                                >
                                    {editingDiscount ? 'Cập nhật' : 'Thêm giảm giá'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Discount List */}
                    <div className="lg:col-span-2 space-y-6">
                        <h2 className="text-xl font-bold">Chương trình giảm giá ({discounts.length})</h2>
                        <div className="bg-white rounded-[2.5rem] shadow-sm border border-stone-100 overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-stone-50 border-b border-stone-100">
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Tên chương trình</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase">Giảm</th>
                                        <th className="p-4 text-xs font-bold text-stone-400 uppercase text-right">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {discounts.map(discount => (
                                        <tr key={discount.id} className="border-b border-stone-50 hover:bg-stone-50/50 transition-colors">
                                            <td className="p-4">
                                                <div className="flex flex-col">
                                                    <p className="font-medium">{discount.name}</p>
                                                    <div className="flex items-center gap-2">
                                                        <span className={cn(
                                                            "w-1.5 h-1.5 rounded-full",
                                                            discount.is_active ? "bg-emerald-500" : "bg-stone-300"
                                                        )} />
                                                        <p className="text-[10px] text-stone-400">
                                                            {products.filter(p => p.discounts?.some(d => d.id === discount.id)).length} món đang áp dụng
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <span className="font-bold text-emerald-600">
                                                    {discount.type === 'percentage' ? `${discount.value}%` : formatPrice(discount.value)}
                                                </span>
                                            </td>
                                            <td className="p-4 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => {
                                                            setEditingDiscount(discount);
                                                            const appliedProductIds = products
                                                                .filter(p => p.discounts?.some(d => d.id === discount.id))
                                                                .map(p => p.id);
                                                            const appliedToppingIds = toppings
                                                                .filter(t => t.discounts?.some(d => d.id === discount.id))
                                                                .map(t => t.id);
                                                            setDiscountProducts(appliedProductIds);
                                                            setDiscountToppings(appliedToppingIds);
                                                        }}
                                                        className="p-2 text-stone-400 hover:text-amber-500 transition-colors"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button
                                                        onClick={async () => {
                                                            if (confirm('Xóa chương trình này?')) {
                                                                const res = await fetch(`/api/admin/discounts/${discount.id}`, { method: 'DELETE' });
                                                                if (res.ok) {
                                                                    if (editingDiscount?.id === discount.id) {
                                                                        setEditingDiscount(null);
                                                                        setDiscountProducts([]);
                                                                        setDiscountToppings([]);
                                                                    }
                                                                    setNotification('Đã xóa chương trình!');
                                                                    fetchData();
                                                                } else {
                                                                    const data = await res.json();
                                                                    setNotification(data.error || 'Lỗi khi xóa chương trình');
                                                                }
                                                                setTimeout(() => setNotification(null), 3000);
                                                            }
                                                        }}
                                                        className="p-2 text-stone-400 hover:text-red-500 transition-colors"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
            {activeTab === 'adminInfo' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                    {/* Add/Edit Admin Form */}
                    <div className="lg:col-span-1 space-y-6">
                        <h2 className="text-xl font-bold flex items-center gap-2">
                            {editingAdmin ? <Edit2 className="text-amber-500" /> : <Plus className="text-stone-400" />}
                            {'Sữa thông tin bank'}
                        </h2>
                        <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 space-y-4 sticky top-8">
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Tên chủ của hàng</label>
                                <input
                                    type="text"
                                    value={editingAdmin?.name || ''}
                                    onChange={e =>
                                        setEditingAdmin({
                                            ...editingAdmin,
                                            name: e.target.value
                                        })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: Nguyễn Văn A"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">SĐT</label>
                                <input
                                    type="text"
                                    value={editingAdmin?.sdt || ''}
                                    onChange={e =>
                                        setEditingAdmin({
                                            ...editingAdmin,
                                            sdt: e.target.value
                                        })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: 099999999"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Tên ngân hàng</label>
                                <input
                                    type="text"
                                    value={editingAdmin?.bank_name || ''}
                                    onChange={e =>
                                        setEditingAdmin({
                                            ...editingAdmin,
                                            bank_name: e.target.value
                                        })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: VIB"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-stone-400 uppercase mb-1 block">Số tài khoảng</label>
                                <input
                                    type="text"
                                    value={editingAdmin?.bank_number || ''}
                                    onChange={e =>
                                        setEditingAdmin({
                                            ...editingAdmin,
                                            bank_number: e.target.value
                                        })
                                    }
                                    className="w-full p-3 bg-stone-50 rounded-xl border-none focus:ring-2 focus:ring-stone-200"
                                    placeholder="Ví dụ: 558454222"
                                />
                            </div>
                            <div className="flex gap-2">
                                {editingAdmin && (
                                    <button
                                        onClick={() => { setEditingAdmin(null); }}
                                        className="flex-1 bg-stone-100 text-stone-600 p-4 rounded-xl font-bold hover:bg-stone-200 transition-colors"
                                    >
                                        Hủy
                                    </button>
                                )}
                                <button
                                    onClick={updateAdminInfo}
                                    className={cn(
                                        "flex-[2] p-4 rounded-xl font-bold transition-colors",
                                        editingAdmin ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-stone-800 text-white hover:bg-stone-900"
                                    )}
                                >
                                    {'Cập nhật'}
                                </button>
                            </div>
                        </div>
                    </div>
                    {/* Discount List */}
                    <div className="lg:col-span-2 space-y-6">
                        <h2 className="text-xl font-bold">Danh sách thông tin({adminInfo.length})</h2>
                        <div className="bg-white rounded-[1rem] shadow-sm overflow-hidden">
                            <div className="overflow-auto max-h-[500px]">
                                <table className="min-w-[800px] w-full text-left">

                                    <thead className="bg-stone-50">
                                        <tr>
                                            <th className="p-4 text-xs font-bold text-stone-400 uppercase">Tên chủ cửa hàng</th>
                                            <th className="p-4 text-xs font-bold text-stone-400 uppercase">SĐT</th>
                                            <th className="p-4 text-xs font-bold text-stone-400 uppercase">Tên Ngân hàng</th>
                                            <th className="p-4 text-xs font-bold text-stone-400 uppercase">Số tài khoản</th>
                                            <th className="p-4 text-xs font-bold text-stone-400 uppercase text-right">Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {adminInfo.map(item => (
                                            <tr key={item.id} className="hover:bg-stone-50/60 transition-colors">
                                                <td className="p-4 font-medium">{item.name}</td>
                                                <td className="p-4 font-medium">{item.sdt}</td>
                                                <td className="p-4 font-medium">{item.bank_name}</td>
                                                <td className="p-4 font-medium">{item.bank_number}</td>
                                                <td className="p-4 text-right">
                                                    <button
                                                        onClick={() => setEditingAdmin(item)}
                                                        className="p-2 text-stone-400 hover:text-amber-500 transition-colors"
                                                    >
                                                        <Edit2 size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )
            }
        </div >
    );
}
