import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { TenantLayout } from './context/TenantContext';
import { ErrorBoundary } from './components/ErrorBoundary';

import MenuPage from './pages/Menu';
import WaiterPage from './pages/Waiter';
import CashierPage from './pages/Cashier';
import KitchenPage from './pages/Kitchen';
import AdminPage from './pages/Admin';
import SuperAdminPage from './pages/super-admin';

function TenantFallbackRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/${slug}/menu`} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <BrowserRouter>
        <Routes>
          {/* 1. Global Super Admin Route (Must be outside TenantLayout) */}
          <Route path="/super-admin" element={<SuperAdminPage />} />

          {/* 2. Tenant Scoped Routes */}
          <Route element={<TenantLayout />} path="/:slug">
            <Route index element={<Navigate to="menu" replace />} />
            <Route path="menu" element={<MenuPage />} />
            <Route path="waiter" element={<WaiterPage />} />
            <Route path="cashier" element={<CashierPage />} />
            <Route path="kitchen" element={<KitchenPage />} />
            <Route path="admin" element={<AdminPage />} />
            {/* Catch typo under a valid tenant: redirect to that tenant's menu */}
            <Route path="*" element={<TenantFallbackRedirect />} />
          </Route>

          {/* 3. Fallbacks */}
          <Route path="/" element={<Navigate to="/test/menu" replace />} />
          <Route path="*" element={
            <div className="min-h-screen bg-[#FFF5EC] flex flex-col items-center justify-center p-6 text-center">
              <div className="w-16 h-16 bg-amber-100 text-[#E86315] rounded-3xl flex items-center justify-center text-2xl font-bold mb-4">
                404
              </div>
              <h1 className="text-2xl font-bold text-stone-900 mb-2">Page Not Found</h1>
              <p className="text-stone-500 max-w-sm">The page you are looking for does not exist.</p>
            </div>
          } />
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
    </ErrorBoundary>
  );
}
