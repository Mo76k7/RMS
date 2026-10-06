import React, { createContext, useContext, useState, useEffect } from 'react';
import { useParams, Outlet } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Loader2 } from 'lucide-react';

const TenantContext = createContext(null);

export const TenantLayout = ({ defaultSlug = 'bole' }) => {
  const { slug } = useParams();
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const formatRestaurant = (data) => {
    if (!data) return null;
    const dna = data.dna_config || {};
    const directSettings = data.settings || {};
    const isServiceChargeOn = Boolean(
      directSettings?.service_charge_enabled ??
      dna?.service_charge_enabled ??
      data?.service_charge_enabled ??
      data?.enable_service_charge ??
      data?.enable_service ??
      false
    );
    const serviceRate = parseFloat(
      data?.service_charge_rate ??
      data?.service_charge ??
      dna?.service_charge_rate ??
      directSettings?.service_charge_rate ??
      5
    ) || 5;

    return {
      ...data,
      enable_service_charge: isServiceChargeOn,
      service_charge_enabled: isServiceChargeOn,
      enable_service: isServiceChargeOn,
      service_charge: serviceRate,
      service_charge_rate: serviceRate,
      settings: {
        customer_payment_verification: 'call_only',
        waiter_payment_verification: 'quick_settle',
        ...dna,
        ...directSettings,
        service_charge_enabled: isServiceChargeOn,
        service_charge_rate: serviceRate
      }
    };
  };

  const refreshRestaurant = async () => {
    if (!restaurant?.id) return;
    const { data } = await supabase
      .from('restaurants')
      .select('id, name, slug, phone, status, logo_url, tagline, hero_image_url, brand_colors, template_id, dna_config, currency, enable_tax, tax_rate, tax_mode, enable_service_charge, service_charge, service_charge_enabled, service_charge_rate, enable_service, payment_methods, payment_credentials, custom_payment_methods, total_tables, menu_layout_style')
      .eq('id', restaurant.id)
      .single();
    if (data) setRestaurant(formatRestaurant(data));
  };

  const fetchTenant = async () => {
    const reservedRoutes = ['menu', 'waiter', 'kitchen', 'cashier', 'admin', 'simulator', 'super-admin'];
    
    // Determine the actual slug
    let targetSlug = slug;
    if (!targetSlug || reservedRoutes.includes(String(targetSlug).toLowerCase())) {
      const searchParams = new URLSearchParams(window.location.search);
      targetSlug = searchParams.get('restaurant') || searchParams.get('slug') || defaultSlug || 'bole';
    }

    setLoading(true);
    let { data, error } = await supabase
      .from('restaurants')
      .select('id, name, slug, phone, status, logo_url, tagline, hero_image_url, brand_colors, template_id, dna_config, currency, enable_tax, tax_rate, tax_mode, enable_service_charge, service_charge, service_charge_enabled, service_charge_rate, enable_service, payment_methods, payment_credentials, custom_payment_methods, total_tables, menu_layout_style')
      .ilike('slug', targetSlug)
      .maybeSingle();

    if (!data) {
      // Fallback: Fetch first active restaurant so pitch demo never breaks
      const fallbackRes = await supabase
        .from('restaurants')
        .select('id, name, slug, phone, status, logo_url, tagline, hero_image_url, brand_colors, template_id, dna_config, currency, enable_tax, tax_rate, tax_mode, enable_service_charge, service_charge, service_charge_enabled, service_charge_rate, enable_service, payment_methods, payment_credentials, custom_payment_methods, total_tables, menu_layout_style')
        .limit(1)
        .maybeSingle();
      if (fallbackRes.data) {
        data = fallbackRes.data;
        error = null;
      }
    }

    if (error || !data) {
      setNotFound(true);
    } else {
      setRestaurant(formatRestaurant(data));
      setNotFound(false);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTenant();
  }, [slug]);

  useEffect(() => {
    if (!restaurant?.id) return;

    // Subscribe to real-time changes on the restaurants table for this restaurant
    const channel = supabase.channel('restaurant-settings-sync')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'restaurants', filter: `id=eq.${restaurant.id}` },
        (payload) => {
          if (payload.new && payload.new.id === restaurant.id) {
            setRestaurant(prev => {
              const updated = {
                ...prev,
                name: payload.new.name,
                phone: payload.new.phone,
                status: payload.new.status,
                logo_url: payload.new.logo_url,
                tagline: payload.new.tagline,
                hero_image_url: payload.new.hero_image_url,
                brand_colors: payload.new.brand_colors,
                template_id: payload.new.template_id,
                dna_config: payload.new.dna_config,
                currency: payload.new.currency,
                enable_tax: payload.new.enable_tax,
                tax_rate: payload.new.tax_rate,
                tax_mode: payload.new.tax_mode,
                enable_service_charge: payload.new.enable_service_charge,
                service_charge_enabled: payload.new.service_charge_enabled,
                enable_service: payload.new.enable_service,
                service_charge: payload.new.service_charge,
                service_charge_rate: payload.new.service_charge_rate,
                payment_methods: payload.new.payment_methods,
                payment_credentials: payload.new.payment_credentials,
                custom_payment_methods: payload.new.custom_payment_methods,
                total_tables: payload.new.total_tables,
                menu_layout_style: payload.new.menu_layout_style
              };
              return formatRestaurant(updated);
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#F8FAF7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#144734]" />
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="min-h-screen bg-[#FFF5EC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 bg-amber-100 text-[#E86315] rounded-3xl flex items-center justify-center text-2xl font-bold mb-4">
          !
        </div>
        <h1 className="text-2xl font-bold text-stone-900 mb-2">Restaurant Not Found</h1>
        <p className="text-stone-500 max-w-sm">The restaurant you are looking for does not exist or the link is incorrect.</p>
      </div>
    );
  }

  return (
    <TenantContext.Provider value={{ restaurant, setRestaurant, refreshRestaurant, loading }}>
      <Outlet />
    </TenantContext.Provider>
  );
};

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant must be used within a TenantLayout');
  }
  return context;
};
