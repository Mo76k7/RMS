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

function LandingPage() {
  const [restaurantSlug, setRestaurantSlug] = React.useState('');

  const handleGo = (e) => {
    e.preventDefault();
    const clean = restaurantSlug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    if (clean) {
      window.location.href = `/${clean}/menu`;
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF5EC] flex flex-col items-center justify-center p-6 text-center font-sans">
      <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-sm border border-stone-200/80 flex flex-col items-center">
        <div className="w-16 h-16 bg-orange-100 text-[#E5601F] rounded-2xl flex items-center justify-center text-2xl font-black mb-4">
          🍽️
        </div>
        <h1 className="text-2xl font-black text-stone-900 mb-2">Restaurant Portal</h1>
        <p className="text-sm text-stone-500 max-w-xs mb-6 font-medium">
          Please access your restaurant via your unique URL (e.g., <span className="font-mono text-stone-700 font-bold bg-stone-100 px-1.5 py-0.5 rounded">/your-restaurant/menu</span>).
        </p>

        <form onSubmit={handleGo} className="w-full space-y-3">
          <div className="relative w-full">
            <input
              type="text"
              value={restaurantSlug}
              onChange={(e) => setRestaurantSlug(e.target.value)}
              placeholder="Enter restaurant name or slug"
              className="w-full px-4 py-3.5 rounded-2xl border border-stone-300 text-stone-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E5601F] focus:border-transparent bg-stone-50"
            />
          </div>
          <button
            type="submit"
            disabled={!restaurantSlug.trim()}
            className="w-full py-3.5 bg-[#E5601F] hover:bg-orange-700 disabled:opacity-50 text-white font-bold text-sm rounded-2xl shadow-sm transition-all active:scale-[0.98]"
          >
            Go to Restaurant
          </button>
        </form>
      </div>
    </div>
  );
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
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={
            <div className="min-h-screen bg-[#FFF5EC] flex flex-col items-center justify-center p-6 text-center font-sans">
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
