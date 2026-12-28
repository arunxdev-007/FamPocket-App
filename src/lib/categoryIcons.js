import {
  ShoppingCart, Home, Zap, Car, HeartPulse, GraduationCap,
  Clapperboard, Repeat, PiggyBank, Package, Utensils, Plane,
  Gift, Dumbbell, Baby, Wrench, Smartphone, BookOpen, CreditCard, Coffee
} from 'lucide-react';

const ICON_MAP = {
  ShoppingCart, Home, Zap, Car, HeartPulse, GraduationCap,
  Clapperboard, Repeat, PiggyBank, Package, Utensils, Plane,
  Gift, Dumbbell, Baby, Wrench, Smartphone, BookOpen, CreditCard, Coffee
};

export const DEFAULT_CATEGORIES = [
  { name: 'Groceries', icon: 'ShoppingCart', color: '#16a34a' },
  { name: 'Rent/EMI', icon: 'Home', color: '#0ea5e9' },
  { name: 'Utilities', icon: 'Zap', color: '#f59e0b' },
  { name: 'Transport', icon: 'Car', color: '#8b5cf6' },
  { name: 'Healthcare', icon: 'HeartPulse', color: '#ef4444' },
  { name: 'Education', icon: 'GraduationCap', color: '#0891b2' },
  { name: 'Entertainment', icon: 'Clapperboard', color: '#ec4899' },
  { name: 'Subscriptions', icon: 'Repeat', color: '#6366f1' },
  { name: 'Savings/Investment', icon: 'PiggyBank', color: '#10b981' },
  { name: 'Snacks', icon: 'Coffee', color: '#d97706' },
  { name: 'Miscellaneous', icon: 'Package', color: '#64748b' },
];

export const ALL_ICONS = [
  'ShoppingCart', 'Home', 'Zap', 'Car', 'HeartPulse', 'GraduationCap',
  'Clapperboard', 'Repeat', 'PiggyBank', 'Package', 'Utensils', 'Plane',
  'Gift', 'Dumbbell', 'Baby', 'Wrench', 'Smartphone', 'BookOpen', 'CreditCard', 'Coffee'
];

export function getCategoryIcon(name) {
  return ICON_MAP[name] || Package;
}