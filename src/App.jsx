import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { TenantLayout } from './context/TenantContext';

import MenuPage from './pages/Menu';
import WaiterPage from './pages/Waiter';
import CashierPage from './pages/Cashier';
import KitchenPage from './pages/Kitchen';
import AdminPage from './pages/Admin';
import SuperAdminPage from './pages/super-admin';

export default function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          {/* 1. Global Super Admin Route (Must be outside TenantLayout) */}
          <Route path="/super-admin" element={<SuperAdminPage />} />

          {/* 2. Tenant Scoped Routes */}
          <Route element={<TenantLayout />} path="/:slug">
            <Route index element={<MenuPage />} />
            <Route path="menu" element={<MenuPage />} />
            <Route path="waiter" element={<WaiterPage />} />
            <Route path="cashier" element={<CashierPage />} />
            <Route path="kitchen" element={<KitchenPage />} />
            <Route path="admin" element={<AdminPage />} />
          </Route>

          {/* 3. Fallbacks */}
          <Route path="/" element={<Navigate to="/test/menu" replace />} />
          <Route path="*" element={<Navigate to="/test/menu" replace />} />
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
}
