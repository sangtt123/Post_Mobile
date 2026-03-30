export interface Discount {
    id: number;
    name: string;
    type: 'percentage' | 'fixed';
    value: number;
    is_active: number;
}

export interface AdminInfo {
    id: number;
    name: string;
    sdt: string;
    bank_name: string;
    bank_number: string;
}

export interface Product {
    id: number;
    name: string;
    price: number;
    category_id: number;
    category_name: string;
    image_url?: string;
    topping_ids?: number[];
    discounts?: Discount[];
}

export interface Topping {
    id: number;
    name: string;
    price: number;
    discounts?: Discount[];
}

export interface Category {
    id: number;
    name: string;
}

export interface OrderItem {
    id: number;
    name: string;
    quantity: number;
    price: number;
    toppings: string[];
}

export interface Order {
    id: number;
    total_price: number;
    original_total_price?: number;
    manual_discount: number;
    manual_discount_type: 'fixed' | 'percentage';
    payment_method: 'cash' | 'qr';
    status: 'pending' | 'paid' | 'completed';
    created_at: string;
    items: OrderItem[];
}

export interface CartItem extends Product {
    quantity: number;
    selectedToppings: Topping[];
}
