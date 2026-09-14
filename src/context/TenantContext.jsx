import React, { createContext, useContext, useState, useEffect } from 'react';
import { useParams, Outlet } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const TenantContext = createContext(null);

export const TenantLayout = () => {
  const { slug } = useParams();
  const [restaurant, setRestaurant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const fetchTenant = async () => {
    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('restaurants')
      .select('*')
      .ilike('slug', slug)
      .single();

    if (error || !data) {
      setNotFound(true);
    } else {
      setRestaurant(data);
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
          if (payload.new) {
            setRestaurant(payload.new);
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
      <div className="min-h-screen bg-[#FFF5EC] flex items-center justify-center font-sans text-stone-500">
        Loading restaurant...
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
    <TenantContext.Provider value={{ restaurant, setRestaurant, refreshRestaurant: fetchTenant }}>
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
